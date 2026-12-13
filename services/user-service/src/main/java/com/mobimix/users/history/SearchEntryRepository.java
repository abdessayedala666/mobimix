package com.mobimix.users.history;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SearchEntryRepository extends MongoRepository<SearchEntry, String> {

    List<SearchEntry> findByUserIdOrderBySearchedAtDesc(String userId);

    List<SearchEntry> findByUserIdOrderBySearchedAtDesc(String userId, Pageable page);

    long deleteByUserId(String userId);
}
