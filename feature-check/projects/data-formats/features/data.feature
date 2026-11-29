Feature: Data-driven scenarios
  Every format bddr reads: one scenario per row, with filters, selectors and column mapping.

  Background:
    Given the prices apple 0.50, pear 0.75, melon 3.00, kiwi gold 0.50

  @id:csv @data:prices.csv
  Scenario: CSV <qty> x <product> costs <total>
    When I buy <qty> "<product>"
    Then I pay <total>

  @id:csv-filtered @data:prices.csv?region=eu&rows=1-2
  Scenario: CSV filtered <product>
    When I buy <qty> "<product>"
    Then I pay <total>

  @id:tsv @data:prices.tsv
  Scenario: TSV <product>
    When I buy <qty> "<product>"
    Then I pay <total>

  @id:json @data:prices.json#catalogue.basket
  Scenario: JSON <product>
    When I buy <qty> "<product>"
    Then I pay <total>

  @id:yaml @data:prices.yaml
  Scenario: YAML <product>
    When I buy <qty> "<product>"
    Then I pay <total>

  @id:xlsx
  Scenario Outline: Excel <item>
    When I buy <qty> "<item>"
    Then I pay <total>

    @data:prices.xlsx#Basket?active=yes @dataField:item=product
    Examples:
      | item | qty | total |
