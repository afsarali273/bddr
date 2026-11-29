Feature: Locks and exclusive
  @id:l1 @lock:db
  Scenario: lock 1
    Given it takes 100 ms
  @id:l2 @lock:db
  Scenario: lock 2
    Given it takes 100 ms
  @id:l3 @lock:db
  Scenario: lock 3
    Given it takes 100 ms
  @id:excl @exclusive
  Scenario: exclusive
    Given it takes 100 ms
