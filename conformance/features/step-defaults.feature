Feature: Scenario-level step defaults and step tags
  The stepRetry tag gives every step of the scenario a retry budget; an explicit step tag wins. Concurrency runs repetitions at once.

  @stepRetry:2
  Scenario: every step may retry twice
    Given a step that passes on attempt 3
  @stepRetry:5
  Scenario: an explicit step tag wins
    Given a step that passes on attempt 3 @retry:1
  @stepTimeout:150ms
  Scenario: step timeout from the scenario
    Given a step that sleeps 400 ms
  Scenario: concurrent repetitions
    Given a step that records its start and end after 150 ms @repeat:3 @concurrency:3
