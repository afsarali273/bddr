Feature: Stable ids
  Default id: <file>::<slug of the name>. A repeated name: the first keeps the plain id, later ones get @<line>. An explicit id wins. Outline rows get [n].

  Scenario: Same Name
    Given I record the scenario id
  Scenario: Same Name
    Given I record the scenario id
  @id:chosen
  Scenario: Has an explicit id
    Given I record the scenario id
  Rule: a rule
    Scenario: Inside a rule
      Given I record the scenario id
  Scenario Outline: Row <n>
    Given I record the scenario id
    Examples:
      | n |
      | 1 |
      | 2 |
