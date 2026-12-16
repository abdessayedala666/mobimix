package com.mobimix.users.history;

import java.time.Instant;

import com.mobimix.users.user.Priority;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("search_history")
public record SearchEntry(
        @Id String id,
        @Indexed String userId,
        Place origin,
        Place destination,
        Priority priority,
        int resultCount,
        String bestTitle,
        Integer bestDurationMin,
        String details,
        Instant searchedAt) {
    public record Place(String label, double lat, double lon) {
    }
}
