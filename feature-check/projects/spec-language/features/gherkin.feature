@area:gherkin @owner:ann
Feature: Gherkin constructs
  Background, rules, data tables, doc strings, outlines with several Examples blocks and key/value tags.

  Background:
    Given a cart with 2 items

  Rule: Discounts
    @id:rule-discount @smoke
    Scenario: Ten percent off
      When I apply a discount of 10%
      Then the total is 18.00 EUR
      And the scenario meta "owner" is "ann"

  Rule: Data arguments
    Scenario: Data table
      Given these products:
        | name  | price |
        | apple | 1.50  |
        | pear  | 2.25  |
      Then the table total is 3.75

    Scenario: Doc string
      Given this JSON:
        """json
        {"items": 3}
        """
      Then the JSON has 3 items

  @id:outline
  Scenario Outline: Add <n> items
    When I add <n> items
    Then the cart has <total> items

    Examples: small
      | n | total |
      | 1 | 3     |

    Examples: large
      | n  | total |
      | 10 | 12    |
