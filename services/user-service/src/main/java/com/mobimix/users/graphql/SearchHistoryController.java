package com.mobimix.users.graphql;

import java.time.Instant;
import java.util.List;

import com.mobimix.users.graphql.Inputs.PlaceInput;
import com.mobimix.users.graphql.Inputs.RecordSearchInput;
import com.mobimix.users.history.SearchEntry;
import com.mobimix.users.history.SearchEntry.Place;
import com.mobimix.users.history.SearchEntryRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Controller;

/** The searches a user made, newest first. Only the last MAX_HISTORY are kept. */
@Controller
public class SearchHistoryController {

    static final int MAX_HISTORY = 50;

    private final SearchEntryRepository history;

    public SearchHistoryController(SearchEntryRepository history) {
        this.history = history;
    }

    @QueryMapping
    public List<SearchEntry> searchHistory(@Argument Integer limit, @AuthenticationPrincipal Jwt jwt) {
        String userId = CurrentUser.id(jwt);
        int size = limit == null ? MAX_HISTORY : Math.max(1, Math.min(limit, MAX_HISTORY));
        return history.findByUserIdOrderBySearchedAtDesc(userId, PageRequest.of(0, size));
    }

    @MutationMapping
    public SearchEntry recordSearch(@Argument RecordSearchInput input, @AuthenticationPrincipal Jwt jwt) {
        String userId = CurrentUser.id(jwt);
        SearchEntry saved = history.save(new SearchEntry(null, userId, place(input.origin()),
                place(input.destination()), input.priority(), Math.max(0, input.resultCount()),
                input.bestTitle(), input.bestDurationMin(), Inputs.checkDetails(input.details()), Instant.now()));

        // keep the history short: drop everything after the newest MAX_HISTORY searches
        List<SearchEntry> all = history.findByUserIdOrderBySearchedAtDesc(userId);
        if (all.size() > MAX_HISTORY) {
            history.deleteAll(all.subList(MAX_HISTORY, all.size()));
        }
        return saved;
    }

    @MutationMapping
    public boolean deleteSearch(@Argument String id, @AuthenticationPrincipal Jwt jwt) {
        String userId = CurrentUser.id(jwt);
        SearchEntry entry = history.findById(id)
                .filter(e -> e.userId().equals(userId)) // users can only delete their own searches
                .orElseThrow(() -> ApiException.notFound("Search not found"));
        history.delete(entry);
        return true;
    }

    @MutationMapping
    public int clearSearchHistory(@AuthenticationPrincipal Jwt jwt) {
        return (int) history.deleteByUserId(CurrentUser.id(jwt));
    }

    private static Place place(PlaceInput input) {
        if (input == null || input.label() == null || input.label().isBlank()) {
            throw ApiException.badRequest("A search needs a start and a destination");
        }
        String label = input.label().strip();
        return new Place(label.length() > 200 ? label.substring(0, 200) : label, input.lat(), input.lon());
    }
}
