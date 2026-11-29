Feature: Reports
  @id:report @group:reports
  Scenario: build the report
    Given the seed export is "ready"

  @id:plain-id
  Scenario: another project's id needs its suffix
    Given reading the seed export by its plain id explains the project suffix
