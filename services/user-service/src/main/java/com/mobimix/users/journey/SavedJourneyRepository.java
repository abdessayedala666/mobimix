package com.mobimix.users.journey;

import java.util.List;

import org.springframework.data.mongodb.repository.MongoRepository;

public interface SavedJourneyRepository extends MongoRepository<SavedJourney, String> {

    List<SavedJourney> findByUserIdOrderByCreatedAtDesc(String userId);
}
