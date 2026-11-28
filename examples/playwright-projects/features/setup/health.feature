@setup
Feature: The shop is up
  The setup project runs first; the browser projects depend on it and are skipped when it fails.

  Scenario: Health check
    When I GET "/api/health"
    Then the status is 200
