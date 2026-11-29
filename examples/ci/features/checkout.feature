Feature: Checkout
  One chain: the later scenarios depend on the first, so they always run on the same shard.

  @id:basket
  Scenario: fill the basket
    Given the checkout service responds in 150 ms
  @dependsOn:basket
  Scenario: pay
    Given the checkout service responds in 150 ms
  @dependsOn:basket
  Scenario: receipt
    Given the checkout service responds in 150 ms
