@serial
Feature: Share a draft across a feature

  Scenario: Start the draft
    Given the draft starts empty
    And I add "gift card" to the checkout draft

  Scenario: Continue the draft
    Then the checkout draft still contains "gift card"
