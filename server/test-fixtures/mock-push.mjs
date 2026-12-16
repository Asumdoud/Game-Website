import { appendFileSync } from 'node:fs'
import webPush from 'web-push'

webPush.sendNotification = async (_subscription, payload) => {
  appendFileSync(process.env.PUSH_TEST_LOG, payload + '\n')
}
