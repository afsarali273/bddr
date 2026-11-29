Feature: Group retry
  With retryMembers: failed only the failed member runs again; the group is retried as a unit.

  @id:steady @group:flow
  Scenario: steady member
    Given I record "steady"
  @id:wobbly @group:flow
  Scenario: member that fails once
    Given a step that passes on execution 2
