@setup
Feature: The shop is up
  The setup project runs first; the browser projects depend on it and are skipped when it fails.

  Scenario: Health check
    Then the shop answers on "/api/health"
