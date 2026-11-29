Feature: JSON data files
  @data:users.json#data.items
  Scenario: user <user>
    Given I record "<user> is <role>"
