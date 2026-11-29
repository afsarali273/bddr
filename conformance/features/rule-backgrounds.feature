@trace-hooks
Feature: Backgrounds and rules
  The feature background runs first, then the rule background, then the scenario. Rule hooks wrap the rule.

  Background:
    Given I record "feature background"

  Rule: with its own background
    Background:
      Given I record "rule background"
    Scenario: in the rule
      Given I record "body"
