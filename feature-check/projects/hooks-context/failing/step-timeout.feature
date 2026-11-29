Feature: Step options timeout
  Scenario: A step slower than its own timeoutMs
    Then a step with a 100 ms timeout that takes 500 ms
