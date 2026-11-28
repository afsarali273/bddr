@group:shop
Feature: Shop

  @id:login @ui
  Scenario: log in
    Given I log in with the current browser

  @dependsOn:login @ui
  Scenario: checkout
    Given the session from "login" is for the current browser
    And the page fails on "firefox-only-bug"

  @api
  Scenario: health
    Given I record "health"
