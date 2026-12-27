package ke.cyclebud.ridelab

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RidePolicyTest {
  private fun eligible(
    state:String?="ACTIVE", running:Boolean=true, registered:Boolean=true,
    provider:Boolean=true, storageFailed:Boolean=false, backlogEmpty:Boolean=true,
    permission:Boolean=true, foreground:Boolean=true, age:Long=20_000L,
    cooldown:Boolean=true
  ) = RidePolicy.shouldRecoverSubscription(state,running,registered,provider,
    storageFailed,backlogEmpty,permission,foreground,age,20_000L,cooldown)

  @Test fun recoversEligibleStaleSubscription() = assertTrue(eligible())
  @Test fun doesNotRecoverWhenProviderUnavailable() = assertFalse(eligible(provider=false))
  @Test fun doesNotRecoverWhenPaused() = assertFalse(eligible(state="PAUSED"))
  @Test fun doesNotRecoverWhenServiceStopped() = assertFalse(eligible(running=false))
  @Test fun doesNotRecoverWhenNotRegistered() = assertFalse(eligible(registered=false))
  @Test fun doesNotRecoverWhenStorageFailed() = assertFalse(eligible(storageFailed=true))
  @Test fun doesNotRecoverWithPendingBatches() = assertFalse(eligible(backlogEmpty=false))
  @Test fun doesNotRecoverWithoutFinePermission() = assertFalse(eligible(permission=false))
  @Test fun doesNotRecoverWhenServiceNotForeground() = assertFalse(eligible(foreground=false))
  @Test fun doesNotRecoverBeforeStaleThreshold() = assertFalse(eligible(age=19_999L))
  @Test fun doesNotRecoverDuringCooldown() = assertFalse(eligible(cooldown=false))
}
