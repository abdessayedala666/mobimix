package com.mobimix.users.history;

import java.time.Instant;

import com.mobimix.users.user.Priority;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * One journey search made by a logged-in user (collection "search_history").
 * It keeps the two places with their coordinates, so the search can be run again in one click,
 * and a short summary of the best result found at that time.
 * details is the full journey as JSON, exactly as the Journey Service returned it, so the
 * frontend can show every step again. It is null for entries saved by older versions.
 */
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
