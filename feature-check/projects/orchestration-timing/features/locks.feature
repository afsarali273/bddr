Feature: Locks
  @lock:db
  Scenario: lock 1
    Given it takes 150 ms
  @lock:db
  Scenario: lock 2
    Given it takes 150 ms
  @lock:db
  Scenario: lock 3
    Given it takes 150 ms
