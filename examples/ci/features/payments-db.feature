Feature: Payments database
  These scenarios share a lock, so they never overlap and always sit on the same shard.

  @lock:payments-db
  Scenario: refund
    Given the payments service responds in 200 ms
  @lock:payments-db
  Scenario: chargeback
    Given the payments service responds in 200 ms
