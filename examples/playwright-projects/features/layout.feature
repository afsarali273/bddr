@ui
Feature: Layout per project
  The same scenario passes on every project because each project brings its own viewport and locale.

  Scenario: The page fits the project's screen and language
    Given I am on the login page
    Then the page is at most as wide as the project allows
    And the browser uses the project's language
