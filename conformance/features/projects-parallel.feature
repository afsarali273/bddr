Feature: Projects in parallel
  With projectMode parallel, copies from different projects share worker slots. Run params reach every scenario.

  @id:p
  Scenario: per project
    Given a step that sleeps 150 ms
    And I record the param "region"
