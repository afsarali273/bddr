Feature: Ambiguous steps and strict mode
  Two definitions matching one step make it ambiguous: the step is not run and the scenario is ambiguous.

  Scenario: ambiguous
    Given a passing step
    When an ambiguous step
    Then a passing step
