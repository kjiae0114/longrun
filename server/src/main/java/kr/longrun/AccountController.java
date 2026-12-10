package kr.longrun;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class AccountController {
    private final AccountMapper accounts;
    private final PasswordEncoder encoder;
    private final SecurityContextRepository contexts;
    private final String unknownPasswordHash;

    AccountController(AccountMapper accounts, PasswordEncoder encoder, SecurityContextRepository contexts) {
        this.accounts = accounts;
        this.encoder = encoder;
        this.contexts = contexts;
        this.unknownPasswordHash = encoder.encode(UUID.randomUUID().toString());
    }
    record Credentials(String email, String password) {}
    record Profile(String email, String displayName, String password) {}
    record Deletion(String password) {}
    record User(String id, String email, String displayName) {}
    record Session(User user, String csrfToken) {}



    @GetMapping("/session")
    Session session(Authentication auth, CsrfToken csrf) {
        AccountMapper.Account account = auth == null ? null : accounts.byId(auth.getName());
        return new Session(account == null ? null : user(account), csrf.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    void register(@RequestBody Credentials body) {
        String email = normalizeEmail(body.email());
        if (!validPassword(body.password()) || body.password().length() < 12) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        if (accounts.insert(UUID.randomUUID().toString(), email, encoder.encode(body.password())) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
    }

    @PostMapping("/login")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void login(@RequestBody Credentials body, HttpServletRequest request, HttpServletResponse response) {
        String email = normalizeEmail(body.email());
        if (accounts.countLoginAttempt(hashEmail(email)) > 10) {
            response.setHeader("Retry-After", "900");
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        }
        AccountMapper.Account account = accounts.byEmail(email);
        String hash = account == null ? unknownPasswordHash : account.passwordHash();
        if (!validPassword(body.password()) || !encoder.matches(body.password(), hash) || account == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        if (request.getSession(false) != null) request.getSession(false).invalidate();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
            account.id().toString(), null, List.of()));
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
    }

    @PatchMapping("/account")
    User update(@RequestBody Profile body, Authentication auth, @RequestHeader("X-Longrun-Account") String expected) {
        requireCurrentAccount(auth, expected);
        String email = normalizeEmail(body.email());
        var account = authenticate(auth, body.password());
        if (body.displayName() == null || body.displayName().strip().length() > 80) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        try {
            if (accounts.update(auth.getName(), body.displayName().strip(), email) == 0) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
            }
        } catch (DuplicateKeyException duplicate) {
            throw new ResponseStatusException(HttpStatus.CONFLICT);
        }
        return new User(account.id().toString(), email, body.displayName().strip());
    }

    @DeleteMapping("/account")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@RequestBody Deletion body, Authentication auth, HttpServletRequest request,
                @RequestHeader("X-Longrun-Account") String expected) {
        requireCurrentAccount(auth, expected);
        var account = authenticate(auth, body.password());
        if (accounts.delete(auth.getName(), account.passwordHash()) == 0) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        invalidate(request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request, Authentication auth, @RequestHeader("X-Longrun-Account") String expected) {
        requireCurrentAccount(auth, expected);
        invalidate(request);
    }

    private static void requireCurrentAccount(Authentication auth, String expected) {
        if (!auth.getName().equals(expected)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private static void invalidate(HttpServletRequest request) {
        if (request.getSession(false) != null) request.getSession(false).invalidate();
        SecurityContextHolder.clearContext();
    }

    private AccountMapper.Account authenticate(Authentication auth, String password) {
        var account = accounts.byId(auth.getName());
        if (account == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        if (!validPassword(password) || !encoder.matches(password, account.passwordHash())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        return account;
    }

    private static String hashEmail(String email) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(email.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }
    private static String normalizeEmail(String input) {
        String email = input == null ? "" : input.strip().toLowerCase(Locale.ROOT);
        if (email.length() > 254 || !email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return email;
    }

    private static boolean validPassword(String password) {
        return password != null && password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    private static User user(AccountMapper.Account account) {
        return new User(account.id().toString(), account.email(), account.displayName());
    }
}
