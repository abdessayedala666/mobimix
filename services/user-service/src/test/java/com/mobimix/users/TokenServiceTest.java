package com.mobimix.users;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import javax.crypto.SecretKey;

import com.mobimix.users.config.SecurityConfig;
import com.mobimix.users.config.TokenService;
import com.mobimix.users.user.Preferences;
import com.mobimix.users.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/** Plain unit tests (no Spring context, no MongoDB). Run with: mvn test */
class TokenServiceTest {

    private final SecurityConfig config = new SecurityConfig();
    private final SecretKey key = config.jwtSecretKey("unit-test-secret-that-is-long-enough-123");

    @Test
    void issuedTokenIsValidAndCarriesTheUserId() {
        TokenService tokens = new TokenService(config.jwtEncoder(key), 24);
        User user = new User("abc123", "ana@example.com", "ana", "hash", Preferences.defaults(), Instant.now());

        Jwt jwt = config.jwtDecoder(key).decode(tokens.issue(user));

        assertEquals("abc123", jwt.getSubject());
        assertEquals("ana@example.com", jwt.getClaimAsString("email"));
        assertTrue(jwt.getExpiresAt().isAfter(Instant.now()));
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        SecretKey otherKey = config.jwtSecretKey("another-secret-that-is-also-long-enough");
        TokenService otherTokens = new TokenService(config.jwtEncoder(otherKey), 24);
        User user = new User("abc123", "ana@example.com", "ana", "hash", Preferences.defaults(), Instant.now());
        JwtDecoder decoder = config.jwtDecoder(key);

        assertThrows(JwtException.class, () -> decoder.decode(otherTokens.issue(user)));
    }

    @Test
    void shortSecretIsRefused() {
        assertThrows(IllegalStateException.class, () -> config.jwtSecretKey("too-short"));
    }

    @Test
    void passwordsAreHashedNotStored() {
        PasswordEncoder encoder = config.passwordEncoder();
        String hash = encoder.encode("correct horse");

        assertFalse(hash.contains("correct horse"));
        assertTrue(encoder.matches("correct horse", hash));
        assertFalse(encoder.matches("wrong", hash));
    }
}
