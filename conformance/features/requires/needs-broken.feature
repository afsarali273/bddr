Feature: Needs broken
  @id:needs-broken-hard @requires:broken.feature
  Scenario: hard requirement
    Given I record "must not run"
  @id:needs-broken-soft @requires:broken.feature:soft
  Scenario: soft requirement
    Given I record "soft requirement ran"
