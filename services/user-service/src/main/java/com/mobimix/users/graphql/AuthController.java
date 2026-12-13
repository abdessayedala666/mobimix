package com.mobimix.users.graphql;

import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;

import com.mobimix.users.config.TokenService;
import com.mobimix.users.graphql.Inputs.AuthPayload;
import com.mobimix.users.user.Preferences;
import com.mobimix.users.user.User;
import com.mobimix.users.user.UserRepository;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Controller;

/** register and login mutations. Both return a JWT and the user. */
@Controller
public class AuthController {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final int MIN_PASSWORD_LENGTH = 8;

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final TokenService tokens;

    public AuthController(UserRepository users, PasswordEncoder passwordEncoder, TokenService tokens) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
    }

    @MutationMapping
    public AuthPayload register(@Argument String email, @Argument String password, @Argument String displayName) {
        String normalized = email.trim().toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(normalized).matches()) {
            throw ApiException.badRequest("Invalid email address");
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            throw ApiException.badRequest("Password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
        if (users.existsByEmail(normalized)) {
            throw ApiException.badRequest("An account already exists for this email");
        }
        String name = (displayName == null || displayName.isBlank())
                ? normalized.substring(0, normalized.indexOf('@'))
                : displayName.trim();

        User user = users.save(new User(null, normalized, name, passwordEncoder.encode(password),
                Preferences.defaults(), Instant.now()));
        return new AuthPayload(tokens.issue(user), user);
    }

    @MutationMapping
    public AuthPayload login(@Argument String email, @Argument String password) {
        User user = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(u -> passwordEncoder.matches(password, u.passwordHash()))
                .orElseThrow(() -> ApiException.unauthorized("Invalid email or password"));
        return new AuthPayload(tokens.issue(user), user);
    }
}
