Feature: Locks and exclusive scenarios
  Scenarios holding the same lock never overlap; an @exclusive scenario runs with nothing else in flight.

  @id:l1 @lock:db
  Scenario: lock one
    Given a step that sleeps 150 ms
  @id:l2 @lock:db
  Scenario: lock two
    Given a step that sleeps 150 ms
  @id:l3 @lock:db
  Scenario: lock three
    Given a step that sleeps 150 ms
  @id:free @lock:other
  Scenario: another lock runs alongside
    Given a step that sleeps 150 ms
  @id:alone @exclusive
  Scenario: exclusive
    Given a step that sleeps 150 ms
