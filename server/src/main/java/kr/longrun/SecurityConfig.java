package kr.longrun;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;

@Configuration
class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean SecurityFilterChain filterChain(HttpSecurity http, SecurityContextRepository contexts) throws Exception {
        return http
            .securityContext(config -> config.securityContextRepository(contexts))
            .authorizeHttpRequests(config -> config
                .requestMatchers("/error").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/session").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/register", "/api/login").permitAll()
                .anyRequest().authenticated())
            .exceptionHandling(config -> config.authenticationEntryPoint((request, response, error) -> response.setStatus(401)))
            .requestCache(config -> config.disable())
            .logout(config -> config.disable())
            .build();
    }
}
