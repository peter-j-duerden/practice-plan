// Everything here is on a free allowance. If the subscription already has a free-tier Cosmos DB account,
// the deployment fails rather than creating one that costs money.
@description('Microsoft account emails that may use the plan, separated by commas.')
param allowedUsers string
param location string = 'uksouth'
param siteLocation string = 'eastus2' // West Europe refuses new customers; only the API runs here

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'practice-plan-${uniqueString(resourceGroup().id)}'
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    capacity: { totalThroughputLimit: 1000 } // the free allowance
    minimalTlsVersion: 'Tls12'
    locations: [{ locationName: location, failoverPriority: 0 }]
    backupPolicy: { type: 'Continuous', continuousModeProperties: { tier: 'Continuous7Days' } }
  }

  resource db 'sqlDatabases' = {
    name: 'practice-plan'
    properties: { resource: { id: 'practice-plan' }, options: { throughput: 400 } }

    resource plans 'containers' = {
      name: 'plans'
      properties: { resource: { id: 'plans', partitionKey: { paths: ['/userId'], kind: 'Hash' } } }
    }
  }
}

resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'practice-plan'
  location: siteLocation
  sku: { name: 'Free', tier: 'Free' }
  properties: {}

  resource settings 'config' = {
    name: 'appsettings'
    properties: {
      ALLOWED_USERS: allowedUsers
      COSMOS_CONNECTION: cosmos.listConnectionStrings().connectionStrings[0].connectionString
    }
  }
}

output url string = 'https://${site.properties.defaultHostname}'
