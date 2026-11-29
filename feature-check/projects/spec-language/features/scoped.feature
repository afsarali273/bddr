Feature: Scoped steps
  The same step text has a different implementation per region tag, so there is no ambiguity.

  @eu
  Scenario: VAT in Europe
    Then the VAT rate is 20%

  @us
  Scenario: Sales tax in the US
    Then the VAT rate is 7%
