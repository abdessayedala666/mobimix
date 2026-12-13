package com.mobimix.users.user;

import java.time.Instant;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/** A MobiMix account (collection "users"). The password is only stored as a BCrypt hash. */
@Document("users")
public record User(
        @Id String id,
        @Indexed(unique = true) String email,
        String displayName,
        String passwordHash,
        Preferences preferences,
        Instant createdAt) {

    public User withPreferences(Preferences newPreferences) {
        return new User(id, email, displayName, passwordHash, newPreferences, createdAt);
    }
}
