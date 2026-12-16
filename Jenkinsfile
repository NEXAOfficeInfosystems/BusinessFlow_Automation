// Declarative pipeline. Requires plugins: Docker Pipeline, HTML Publisher, Allure, JUnit.
// Credentials (Jenkins > Manage Credentials):
//   businessflow-user  (Username with password)  -> USER_USERNAME / USER_PASSWORD
//   slack-webhook      (Secret text)             -> SLACK_WEBHOOK_URL
pipeline {
  agent {
    docker {
      // Keep this tag in sync with the @playwright/test version in package.json.
      image 'mcr.microsoft.com/playwright:v1.65.2-noble'
      args '--ipc=host'
    }
  }

  options {
    timestamps()
    timeout(time: 45, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20'))
  }

  parameters {
    // The Playwright image has WebKit but not branded Chrome/Edge. To run the chrome and edge
    // projects here, use an image with those browsers installed.
    string(name: 'PROJECTS', defaultValue: 'api safari', description: 'Space-separated Playwright projects')
    string(name: 'GREP', defaultValue: '', description: 'Optional tag filter, e.g. @smoke')
  }

  environment {
    CI = 'true'
    ENV = 'qa'
    npm_config_cache = "${WORKSPACE}/.npm"
  }

  stages {
    stage('Install') {
      steps { sh 'npm ci' }
    }

    stage('Quality gates') {
      parallel {
        stage('Lint') { steps { sh 'npm run lint' } }
        stage('Type check') { steps { sh 'npm run typecheck' } }
      }
    }

    stage('Test') {
      steps {
        withCredentials([
          usernamePassword(credentialsId: 'businessflow-user', usernameVariable: 'USER_USERNAME', passwordVariable: 'USER_PASSWORD')
        ]) {
          script {
            def projectFlags = params.PROJECTS.trim().split(/\s+/).collect { "--project=${it}" }.join(' ')
            def grepFlag = params.GREP?.trim() ? "--grep '${params.GREP.trim()}'" : ''
            sh "npx playwright test ${projectFlags} ${grepFlag}"
          }
        }
      }
    }
  }

  post {
    always {
      junit testResults: 'reports/junit.xml', allowEmptyResults: true
      publishHTML(target: [reportDir: 'reports/html', reportFiles: 'index.html', reportName: 'Playwright Report', keepAll: true, allowMissing: true, alwaysLinkToLastBuild: true])
      allure includeProperties: false, results: [[path: 'allure-results']]
      archiveArtifacts artifacts: 'reports/**, test-results/**, logs/**', allowEmptyArchive: true
    }
    failure {
      withCredentials([string(credentialsId: 'slack-webhook', variable: 'SLACK_WEBHOOK_URL')]) {
        sh 'node scripts/notify-slack.js || true'
      }
    }
    cleanup {
      // Without this, the next build's Allure report would include this build's results.
      sh 'rm -rf allure-results'
    }
  }
}
