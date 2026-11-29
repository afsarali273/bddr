Feature: Passing data between scenarios
  A scenario exports values; a scenario that depends on it reads them with ctx.from(id).

  @id:producer
  Scenario: producer
    Given I export "order-42" as "orderId"

  @dependsOn:producer
  Scenario: consumer
    Given I record "orderId" exported by "producer"
    And I record "missing" exported by "producer"
