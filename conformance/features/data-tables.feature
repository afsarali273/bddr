Feature: Data table views
  Scenario: hashes, rows hash and raw
    Given I record the table hashes
      | name | role  |
      | ann  | admin |
      | bob  | user  |
    And I record the table rows hash
      | env     | staging |
      | retries | 2       |
    And I record the table raw
      | a | b |
      | c | d |
