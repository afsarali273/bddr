Feature: Retry only matching errors
  Scenario: Transient error is retried
    Then the first attempt fails with "transient network blip"
  Scenario: Permanent error is not retried
    Then this always fails with "permanent: wrong password"
  Scenario: The analyzer vetoes this one
    Then the first attempt fails with "transient but vetoed by NO-RETRY"
