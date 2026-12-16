package com.mobimix.users.user;

import java.time.Instant;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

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
