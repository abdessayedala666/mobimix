package com.mobimix.users.graphql;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import com.mobimix.users.graphql.Inputs.PlaceInput;
import com.mobimix.users.graphql.Inputs.RecordSearchInput;
import com.mobimix.users.history.SearchEntry;
import com.mobimix.users.history.SearchEntryRepository;
import com.mobimix.users.user.Priority;
import org.junit.jupiter.api.Test;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.security.oauth2.jwt.Jwt;

/** Unit tests with a mocked repository (no Spring context, no MongoDB). */
class SearchHistoryControllerTest {

    private final SearchEntryRepository repo = mock(SearchEntryRepository.class);
    private final SearchHistoryController controller = new SearchHistoryController(repo);

    private static Jwt jwtFor(String userId) {
        return Jwt.withTokenValue("t").header("alg", "HS256").subject(userId).build();
    }

    private static SearchEntry entry(String id, String userId) {
        SearchEntry.Place place = new SearchEntry.Place("Commerce", 47.21, -1.55);
        return new SearchEntry(id, userId, place, place, Priority.BALANCED, 3, "Tram 1", 12, null, Instant.now());
    }

    private static RecordSearchInput input(String originLabel) {
        return new RecordSearchInput(new PlaceInput(originLabel, 47.2177, -1.5417),
                new PlaceInput("Trentemoult", 47.1952, -1.5791), Priority.GREENEST, 2, "Tram 1 + Navibus N1", 43, "{\"title\":\"Tram 1 + Navibus N1\"}");
    }

    @Test
    void recordSearchStoresTheSearchForTheLoggedInUser() {
        when(repo.save(any())).thenAnswer(call -> call.getArgument(0));
        when(repo.findByUserIdOrderBySearchedAtDesc("u1")).thenReturn(List.of());

        SearchEntry saved = controller.recordSearch(input("  Gare de Nantes "), jwtFor("u1"));

        assertEquals("u1", saved.userId());
        assertEquals("Gare de Nantes", saved.origin().label()); // label is trimmed
        assertEquals(Priority.GREENEST, saved.priority());
        assertEquals("{\"title\":\"Tram 1 + Navibus N1\"}", saved.details());
        verify(repo, never()).deleteAll(any());
    }

    @Test
    void historyIsCappedToTheNewestSearches() {
        List<SearchEntry> all = new ArrayList<>();
        for (int i = 0; i < SearchHistoryController.MAX_HISTORY + 2; i++) {
            all.add(entry("e" + i, "u1"));
        }
        when(repo.save(any())).thenAnswer(call -> call.getArgument(0));
        when(repo.findByUserIdOrderBySearchedAtDesc("u1")).thenReturn(all);

        controller.recordSearch(input("Gare de Nantes"), jwtFor("u1"));

        verify(repo).deleteAll(all.subList(SearchHistoryController.MAX_HISTORY, all.size()));
    }

    @Test
    void aSearchWithoutStartIsRejected() {
        ApiException error = assertThrows(ApiException.class, () -> controller.recordSearch(input(" "), jwtFor("u1")));
        assertEquals(ErrorType.BAD_REQUEST, error.getType());
    }

    @Test
    void abnormallyLargeDetailsAreRejected() {
        ApiException error = assertThrows(ApiException.class, () -> Inputs.checkDetails("x".repeat(50_001)));
        assertEquals(ErrorType.BAD_REQUEST, error.getType());
    }

    @Test
    void usersCannotDeleteSomeoneElsesSearch() {
        when(repo.findById("e1")).thenReturn(Optional.of(entry("e1", "someone-else")));

        ApiException error = assertThrows(ApiException.class, () -> controller.deleteSearch("e1", jwtFor("u1")));
        assertEquals(ErrorType.NOT_FOUND, error.getType());
        verify(repo, never()).delete(any());
    }

    @Test
    void historyNeedsALogin() {
        ApiException error = assertThrows(ApiException.class, () -> controller.searchHistory(3, null));
        assertEquals(ErrorType.UNAUTHORIZED, error.getType());
    }
}
