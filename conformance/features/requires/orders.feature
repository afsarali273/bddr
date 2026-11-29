@requires:login.feature
Feature: Orders
  Every scenario waits for every scenario of login.feature.

  @id:order
  Scenario: place an order
    Given I record "order"
