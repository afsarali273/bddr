Feature: Soft assertions
  A soft failure is recorded, the step finishes, and the step fails at its end; later steps are skipped.

  Scenario: soft failure
    Given a soft check fails with "price was wrong"
    And I record "after soft"
  Scenario: no soft failure
    Given I record "clean"
