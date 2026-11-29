@shop
Feature: Shop
  @id:cart
  Scenario: cart
    Given it takes 80 ms
    And I export "cart"
  @id:checkout @dependsOn:cart
  Scenario: checkout
    Given the export of "cart" is "cart"
  @id:pay @dependsOn:checkout @lock:gateway
  Scenario: pay
    Given it takes 80 ms
