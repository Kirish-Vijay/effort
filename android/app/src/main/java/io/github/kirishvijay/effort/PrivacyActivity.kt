package io.github.kirishvijay.effort

import android.os.Bundle
import androidx.activity.ComponentActivity

// What Health Connect shows when someone taps "why does this app want my data?".
class PrivacyActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(
            Ui.screen(
                this,
                Ui.title(this, "Your data"),
                Ui.body(
                    this,
                    "Effort only reads what you allow, and you can say no to any of it.",
                ),
                Ui.body(
                    this,
                    "What your squad sees\n\nYour daily steps, from Health Connect, and your minutes in short-video apps like " +
                        "TikTok and Instagram, from Android's usage access. Effort sends the daily totals to your account " +
                        "for the game. With the app open, it can also use your phone's own step counter to keep the count moving.",
                ),
                Ui.body(
                    this,
                    "What only you see\n\nIf you turn on health readings in the Fitness tab, Effort also reads the kinds you " +
                        "allow from Health Connect:\n\n" +
                        "Activity: distance, active calories, floors climbed and workouts.\n" +
                        "Heart: resting heart rate, VO2 max and blood oxygen.\n" +
                        "Sleep: when you slept and when you were awake, to work out how long.\n\n" +
                        "It also works out how your steps spread over the day and how many minutes were brisk.\n\n" +
                        "Effort saves a summary of each day to your account, to show you your own fitness. Your squad never " +
                        "sees it. It's never sold and never used for ads.",
                ),
                Ui.body(
                    this,
                    "How to stop\n\nTurn health readings off in the Fitness tab and every one saved to your account is deleted. " +
                        "Turning a permission off in Health Connect, or Settings → Usage access, stops new readings but " +
                        "keeps what's already saved.",
                ),
                Ui.button(this, "OK", Ui.Style.Secondary) { finish() },
            ),
        )
    }
}
