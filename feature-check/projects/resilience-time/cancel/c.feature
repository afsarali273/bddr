@cancel
Feature: Ctrl+C
  Scenario: a long scenario
    Given a cancellable step that takes 5000 ms
  Scenario: never starts
    Given a step that takes 10 ms
