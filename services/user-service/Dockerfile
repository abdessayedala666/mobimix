# ---- build stage: compile with Maven (no Java needed on your machine)
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package -DskipTests

# ---- runtime stage: small JRE image with only the jar
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/target/user-service.jar app.jar
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=5 \
  CMD curl -fs http://localhost:4000/actuator/health || exit 1
ENTRYPOINT ["java", "-jar", "app.jar"]
