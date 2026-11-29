Feature: Step-level repeat and retry

  Scenario: Repeat a step with an index
    Given I record item "row-{{i}} of {{n}}" @repeat:5
    Then 5 items were recorded

  Scenario: Repeat concurrently
    Given a 100 ms task number {{i}} @repeat:6 @concurrency:6
    Then the 6 tasks overlapped

  Scenario: Retry a polling step with delay and backoff
    Given a job that is ready after 3 checks
    Then the job is ready @retry:4 @delay:60ms @backoff:2
    And the waits between checks grew from 60 ms to 120 ms

  @stepRetry:3
  Scenario: Scenario-wide default step retry
    Then a step that passes on its third attempt

  @retry:2
  Scenario: Scenario retry recovers a transient failure
    Then the first attempt of this scenario fails

  @group:flakygroup @id:g-stable
  Scenario: Group member that passes
    Then the group run is counted

  @group:flakygroup @id:g-flaky
  Scenario: Group member that fails on the first group run
    Then this fails on the first group attempt
