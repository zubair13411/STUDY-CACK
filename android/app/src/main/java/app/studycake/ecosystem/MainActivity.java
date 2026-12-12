package app.studycake.ecosystem;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ensureNotificationChannels();
    }

    private void ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }

        createChannel(
            manager,
            "studycake-deadlines",
            "Task & Exam Deadlines",
            "Calm reminders before assignments and exam deadlines",
            NotificationManager.IMPORTANCE_HIGH
        );
        createChannel(
            manager,
            "studycake-focus",
            "Focus Sessions",
            "Completion alerts for focus intervals",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        createChannel(
            manager,
            "studycake-breaks",
            "Break Reminders",
            "Gentle rest cues after study blocks",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        createChannel(
            manager,
            "studycake-revision",
            "Spaced Revision",
            "1-3-7-14-30 day spaced repetition prompts",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        createChannel(
            manager,
            "studycake-general",
            "Study Cake General",
            "Test notifications and system updates",
            NotificationManager.IMPORTANCE_DEFAULT
        );
    }

    private void createChannel(
        NotificationManager manager,
        String id,
        String name,
        String description,
        int importance
    ) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
    }
}
