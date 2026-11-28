@ui
Feature: Layout per project
  The same scenario passes on every project because each project brings its own window size.

  Scenario: The window fits the project
    Given I am on the login page
    Then the window is at most as wide as the project allows
