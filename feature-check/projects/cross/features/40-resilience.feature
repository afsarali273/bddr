Feature: Failure handling
  @id:flaky @retry:2
  Scenario: flaky
    Given the first attempt fails
  @id:quarantined @quarantine:known-bug
  Scenario: quarantined
    Given this always fails
  @id:broken
  Scenario: broken only when the service is down
    Given the service is healthy
  @id:uses-broken @dependsOn:broken
  Scenario: hard dependent
    Given it takes 10 ms
  @id:soft-broken @dependsOn:broken:soft
  Scenario: soft dependent
    Given it takes 10 ms
