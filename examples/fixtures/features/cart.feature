Feature: An isolated cart per attempt

  Scenario: Add an item
    Given my cart is empty
    When I add "apple" to my cart
    Then my cart contains only "apple"

  @retry:1
  Scenario: Retry starts with a fresh cart
    Given my cart is empty
    When I add "pear" to my cart
    Then checkout is available on attempt 2
    And my cart contains only "pear"
