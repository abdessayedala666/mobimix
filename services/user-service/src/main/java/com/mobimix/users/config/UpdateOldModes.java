package com.mobimix.users.config;

import java.util.List;

import com.mobimix.users.user.Preferences;
import org.bson.Document;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

/**
 * Accounts and journeys saved by older versions can contain transport modes that no longer exist:
 * BICLOO became BIKESHARE (Voi replaced Bicloo in Nantes) and TRAIN was removed.
 * They are updated once at startup, otherwise these documents could not be read.
 */
@Component
public class UpdateOldModes implements ApplicationRunner {

    private final MongoTemplate mongo;

    public UpdateOldModes(MongoTemplate mongo) {
        this.mongo = mongo;
    }

    @Override
    public void run(ApplicationArguments args) {
        update("users", "preferences.allowedModes");
        update("saved_journeys", "modes");

        // an account that only allowed trains would have no mode left: back to the default ones
        List<String> all = Preferences.defaults().allowedModes().stream().map(Enum::name).toList();
        mongo.updateMulti(Query.query(Criteria.where("preferences.allowedModes").size(0)),
                new Update().set("preferences.allowedModes", all), Document.class, "users");
    }

    private void update(String collection, String field) {
        mongo.updateMulti(Query.query(Criteria.where(field).is("BICLOO")),
                new Update().set(field + ".$", "BIKESHARE"), Document.class, collection);
        mongo.updateMulti(Query.query(Criteria.where(field).is("TRAIN")),
                new Update().pull(field, "TRAIN"), Document.class, collection);
    }
}
