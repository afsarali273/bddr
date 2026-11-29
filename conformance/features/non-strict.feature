Feature: Non-strict mode
  With strict off, pending and undefined steps do not fail the run (failed steps still do).

  Scenario: pending
    Given a pending step
  Scenario: undefined
    Given nobody defined this step
