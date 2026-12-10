package kr.longrun;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.HashSet;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/plays")
class PlayController {
    private final PlayMapper plays;

    PlayController(PlayMapper plays) {
        this.plays = plays;
    }
    record Change(String accountId, Long revision, JsonNode plays) {}

    @GetMapping(value = "/{accountId}", produces = MediaType.APPLICATION_JSON_VALUE)
    String read(@PathVariable String accountId, Authentication auth) {
        requireOwner(accountId, auth);
        String snapshot = plays.snapshot(auth.getName());
        if (snapshot == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return snapshot;
    }

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void save(@RequestBody Change change, Authentication auth) {
        requireOwner(change.accountId(), auth);
        if (change.revision() == null || change.revision() < 0) invalid();
        validate(change.plays());

        if (plays.advanceRevision(auth.getName(), change.revision()) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        try {
            plays.clear(auth.getName());
            plays.insertAll(auth.getName(), change.plays().toString());
        } catch (DataIntegrityViolationException invalidData) {
            invalid();
        }
    }

    private static void requireOwner(String accountId, Authentication auth) {
        if (!auth.getName().equals(accountId)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private static void validate(JsonNode list) {
        if (list == null || !list.isArray()) invalid();
        var ids = new HashSet<String>();
        for (JsonNode play : list) {
            for (String name : List.of("id", "situation", "cause", "problem", "response", "insight")) {
                if (!play.path(name).isTextual()) invalid();
            }
            String id = play.path("id").asText();
            if (id.isEmpty() || id.length() > 256 || !ids.add(id) || play.path("situation").asText().isBlank()) invalid();

            try {
                OffsetDateTime.parse(text(play, "createdAt"));
                for (String name : List.of("completedAt", "deletedAt")) {
                    String value = nullableText(play, name);
                    if (value != null) OffsetDateTime.parse(value);
                }
                String date = nullableText(play, "problemOccurredAt");
                if (date != null) LocalDate.parse(date);
            } catch (DateTimeParseException badDate) {
                invalid();
            }
            for (String name : List.of("stressChange", "controlChange")) nullableText(play, name);
            for (String name : List.of("execution", "result", "nextAction")) {
                JsonNode section = play.path(name);
                nullableText(section, "state");
                text(section, name.equals("nextAction") ? "content" : "explanation");
            }
            if (!play.path("completedAt").isNull()) {
                for (String name : List.of("cause", "problem", "response")) {
                    if (text(play, name).isBlank()) invalid();
                }
                if ("DEFINED".equals(nullableText(play.path("nextAction"), "state")) &&
                    text(play.path("nextAction"), "content").isBlank()) invalid();
            }
        }
    }

    private static String nullableText(JsonNode node, String name) {
        return node.path(name).isNull() ? null : text(node, name);
    }

    private static String text(JsonNode node, String name) {
        if (!node.path(name).isTextual()) invalid();
        return node.path(name).asText();
    }

    private static void invalid() {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    }
}
