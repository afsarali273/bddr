Feature: Slow
  Scenario: A step that is still running when the signal arrives
    Given a step that takes 10 s
  Scenario: Never reached
    Given a step that takes 10 s
