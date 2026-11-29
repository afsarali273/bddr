Feature: Parameter types
  Built-in {int}, {float}, {word} and {string}, a custom type, and regular-expression steps convert the same way in every port.

  Scenario: typed values
    Given I record the int 42
    And I record the int -7
    And I record the float 1.5
    And I record the word hello
    And I record the colour green
    And I record "quoted text"
    And I record the regex capture 12-abc
